const test=require('node:test');
const assert=require('node:assert/strict');
const {taskInput,dueDate,repositoryUrl,taskStatus,membership}=require('../services/workspaceService');
const id='1234567890abcdef12345678';
test('workspace membership filter ties acceptance to same applicant',()=>{
    assert.deepEqual(membership(id),{$or:[{owner:id},{requests:{$elemMatch:{applicant:id,status:'accepted'}}}]});
});
test('tasks, dates and repository links validate without coercion',()=>{
    assert.deepEqual(taskInput({title:' Test ',kind:'milestone',assignee:id,dueDate:'2028-02-29'}),{title:'Test',description:'',kind:'milestone',assignee:id,dueDate:new Date('2028-02-29T00:00:00.000Z')});
    for(const d of ['2027-02-29','2028-13-01',{},'tomorrow'])assert.throws(()=>dueDate(d),{status:400});
    for(const u of ['javascript:alert(1)','https://github.com.evil.test/a/b','https://x@github.com/a/b','https://github.com/a/b?x=1','https://github.com/a/b/issues','https://github.com:8080/a/b'])assert.throws(()=>repositoryUrl(u),{status:400});
    assert.equal(repositoryUrl('https://github.com/alex/project/'),'https://github.com/alex/project');
    assert.throws(()=>taskInput({title:'ok',assignee:{id}}),{status:400});
    assert.throws(()=>taskStatus('complete'),{status:400});
});
